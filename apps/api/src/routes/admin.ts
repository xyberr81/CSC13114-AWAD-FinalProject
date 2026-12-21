// PA#3 (FAQ-01): admin creates classes and accounts and assigns TAs; a TA adds students to their class.
// Contract pa3-api.md §2.3, §3, and admin.md §1.1, §1.2, §2.
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { FastifyPluginCallback } from 'fastify';
import { createAccess, type Role } from '../access.js';
import { parseId } from '../auth.js';
import { classMembers, classes, users } from '../db/schema.js';
import { hashPassword } from '../password.js';
import { ProblemError } from '../problem.js';
import { classSchema, noContent, responses, text, userSchema } from '../schemas.js';
import type { RouteDeps } from './deps.js';

const MAX_PAGE = 2_147_483_647;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

interface ListUsersRoute {
  Querystring: { q?: string; role?: Role; page?: string; pageSize?: string };
}
interface SetPasswordRoute {
  Params: { userId: string };
  Body: { adminPassword: string; newPassword: string };
}
interface CreateUserRoute {
  Body: { email: string; password: string; role: Role };
}
interface CreateClassRoute {
  Body: { code: string; name: string };
}
interface RenameClassRoute {
  Body: { name: string };
}
interface RemoveMemberRoute {
  Params: { classId: string; userId: string };
}
interface AddMemberRoute {
  Body: { email: string; role: 'ta' | 'student' };
}

const createUserBody = {
  type: 'object',
  required: ['email', 'password', 'role'],
  properties: {
    email: { type: 'string', format: 'email', maxLength: 254 },
    password: text(8, 200, { blank: true }),
    role: { type: 'string', enum: ['admin', 'ta', 'student'] },
  },
} as const;

const listUsersQuery = {
  type: 'object',
  properties: {
    q: { ...text(1, 254, { blank: true }), description: 'A part of the email, in any case.' },
    role: { type: 'string', enum: ['admin', 'ta', 'student'] },
    page: {
      type: 'string',
      'x-digits': MAX_PAGE,
      description: 'An integer from 1, in digits. Default 1.',
    },
    pageSize: {
      type: 'string',
      'x-digits': MAX_PAGE_SIZE,
      description: `An integer from 1 to ${MAX_PAGE_SIZE}, in digits. Default ${DEFAULT_PAGE_SIZE}.`,
    },
  },
} as const;

const userPageSchema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { ...userSchema.properties, createdAt: { type: 'string' } },
      },
    },
    page: { type: 'integer' },
    pageSize: { type: 'integer' },
    total: { type: 'integer' },
  },
} as const;

const setPasswordBody = {
  type: 'object',
  required: ['adminPassword', 'newPassword'],
  properties: {
    adminPassword: text(1, 200, { blank: true }),
    newPassword: text(8, 200, { blank: true }),
  },
} as const;

const createClassBody = {
  type: 'object',
  required: ['code', 'name'],
  properties: { code: text(1, 50), name: text(1, 200) },
} as const;

const renameClassBody = {
  type: 'object',
  required: ['name'],
  properties: { name: text(1, 200) },
} as const;

const addMemberBody = {
  type: 'object',
  required: ['email', 'role'],
  properties: {
    email: text(1, 254, { blank: true }),
    role: { type: 'string', enum: ['ta', 'student'] },
  },
} as const;

export const adminRoutes: FastifyPluginCallback<RouteDeps> = (app, deps, done) => {
  const { db } = deps;
  const access = createAccess(deps);

  const adminOnly = access.guard(['admin']);
  const adminOnAccount = access.guard(['admin'], (_caller, params) =>
    access.accountOf(params.userId),
  );
  const anyone = access.guard(['admin', 'ta', 'student']);
  const adminOnClass = access.guard(['admin'], (caller, params) =>
    access.classOf(caller, params.classId),
  );
  const classMember = access.guard(['admin', 'ta'], (caller, params) =>
    access.classOf(caller, params.classId),
  );

  app.post<CreateUserRoute>(
    '/users',
    {
      onRequest: adminOnly.onRequest,
      schema: { body: createUserBody, response: responses({ 201: userSchema }) },
    },
    async (request, reply) => {
      const { email, password, role } = request.body;
      const passwordHash = await hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({ email: email.toLowerCase(), passwordHash, role })
        .onConflictDoNothing()
        .returning({ id: users.id, email: users.email, role: users.role });
      if (!created) throw new ProblemError('email-taken', 'An account with this email exists.');
      return reply.status(201).send(created);
    },
  );

  app.get<ListUsersRoute>(
    '/users',
    {
      onRequest: adminOnly.onRequest,
      schema: { querystring: listUsersQuery, response: responses({ 200: userPageSchema }) },
    },
    async (request) => {
      const { q, role } = request.query;
      const page = Number(request.query.page ?? 1);
      const pageSize = Number(request.query.pageSize ?? DEFAULT_PAGE_SIZE);
      const matches = and(
        // Not LIKE: there `%` and `_` of the search text would match anything.
        q === undefined ? undefined : sql`strpos(lower(${users.email}), lower(${q})) > 0`,
        role === undefined ? undefined : eq(users.role, role),
      );
      const [rows, total] = await Promise.all([
        db
          .select({
            id: users.id,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(matches)
          .orderBy(desc(users.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.$count(users, matches),
      ]);
      const items = rows.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }));
      return { items, page, pageSize, total };
    },
  );

  app.put<SetPasswordRoute>(
    '/users/:userId/password',
    {
      onRequest: adminOnAccount.onRequest,
      schema: { body: setPasswordBody, response: responses({ 204: noContent }) },
    },
    async (request, reply) => {
      const { caller, target: account } = adminOnAccount.of(request);
      const { adminPassword, newPassword } = request.body;
      if (account.role === 'admin') {
        throw new ProblemError(
          'forbidden',
          "An admin's password can only be changed by its owner.",
        );
      }
      await access.confirmPassword(caller, adminPassword);
      const passwordHash = await hashPassword(newPassword);
      await db.update(users).set({ passwordHash }).where(eq(users.id, account.id));
      request.log.info(
        { adminId: caller.id, accountId: account.id },
        'an admin set the password of an account',
      );
      return reply.status(204).send();
    },
  );

  app.post<CreateClassRoute>(
    '/classes',
    {
      onRequest: adminOnly.onRequest,
      schema: { body: createClassBody, response: responses({ 201: classSchema }) },
    },
    async (request, reply) => {
      // Named one by one: the body may carry fields that are columns but not the client's to set.
      const { code, name } = request.body;
      const [created] = await db
        .insert(classes)
        .values({ code, name })
        .onConflictDoNothing()
        .returning({ id: classes.id, code: classes.code, name: classes.name });
      if (!created) throw new ProblemError('class-code-taken', 'A class with this code exists.');
      return reply.status(201).send(created);
    },
  );

  app.get(
    '/classes',
    {
      onRequest: anyone.onRequest,
      schema: {
        response: responses({
          200: { type: 'object', properties: { items: { type: 'array', items: classSchema } } },
        }),
      },
    },
    async (request) => ({ items: await access.classesOf(anyone.of(request).caller) }),
  );

  app.patch<RenameClassRoute>(
    '/classes/:classId',
    {
      onRequest: adminOnClass.onRequest,
      schema: { body: renameClassBody, response: responses({ 200: classSchema }) },
    },
    async (request) => {
      const { target: cls } = adminOnClass.of(request);
      const { name } = request.body;
      await db.update(classes).set({ name }).where(eq(classes.id, cls.id));
      return { ...cls, name };
    },
  );

  app.get(
    '/classes/:classId/members',
    {
      onRequest: classMember.onRequest,
      schema: {
        response: responses({
          200: { type: 'object', properties: { items: { type: 'array', items: userSchema } } },
        }),
      },
    },
    async (request) => {
      const { target: cls } = classMember.of(request);
      const items = await db
        .select({ id: users.id, email: users.email, role: classMembers.role })
        .from(classMembers)
        .innerJoin(users, eq(users.id, classMembers.userId))
        .where(eq(classMembers.classId, cls.id))
        // An enum sorts in the order schema.ts declares it: ta, then student.
        .orderBy(asc(classMembers.role), asc(users.id));
      return { items };
    },
  );

  app.post<AddMemberRoute>(
    '/classes/:classId/members',
    {
      onRequest: classMember.onRequest,
      schema: {
        body: addMemberBody,
        response: responses({
          200: {
            type: 'object',
            properties: { classId: { type: 'integer' }, user: userSchema },
          },
        }),
      },
    },
    async (request) => {
      const { caller, target: cls } = classMember.of(request);
      const { email, role } = request.body;

      // An admin adds a TA, a TA adds a student; checked after the body, as check 6 (§3.3).
      if (role !== (caller.role === 'admin' ? 'ta' : 'student')) {
        throw new ProblemError('forbidden', `Your role may not add a ${role} to a class.`);
      }

      const [user] = await db
        .select({ id: users.id, email: users.email, role: users.role })
        .from(users)
        .where(eq(users.email, email.toLowerCase()));
      if (user?.role !== role) {
        throw new ProblemError('user-not-eligible', `No ${role} account has this email.`);
      }

      await db
        .insert(classMembers)
        .values({ classId: cls.id, userId: user.id, role })
        .onConflictDoNothing();
      return { classId: cls.id, user };
    },
  );

  // In a scope of its own, because the parser below must not apply to the other routes.
  void app.register((scope, _opts, scopeDone) => {
    // admin.md §2.3: whatever body a client sends along, it is not read and cannot be refused.
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', (_request, _payload, parsed) => {
      parsed(null);
    });

    scope.delete<RemoveMemberRoute>(
      '/classes/:classId/members/:userId',
      {
        onRequest: adminOnClass.onRequest,
        schema: { response: responses({ 204: noContent }) },
      },
      async (request, reply) => {
        const { target: cls } = adminOnClass.of(request);
        const userId = parseId(request.params.userId);
        if (userId === null) throw new ProblemError('not-found', 'No such member.');
        const member = and(eq(classMembers.classId, cls.id), eq(classMembers.userId, userId));

        const { rowCount } = await db
          .delete(classMembers)
          .where(and(member, eq(classMembers.role, 'ta')));
        if (rowCount === 0) {
          const student = await db.$count(classMembers, member);
          throw student > 0
            ? new ProblemError('forbidden', 'An admin removes TAs from a class, not students.')
            : new ProblemError('not-found', 'No such member.');
        }
        return reply.status(204).send();
      },
    );
    scopeDone();
  });

  done();
};
