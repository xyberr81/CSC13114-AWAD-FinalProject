import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { redirectIfAuthenticatedMiddleware } from '~/auth/middleware';
import { writeSession } from '~/auth/session';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Field, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';

export const clientMiddleware = [redirectIfAuthenticatedMiddleware];

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const login = $api.useMutation('post', '/v1/auth/login');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblemError(null);

    try {
      const data = await login.mutateAsync({
        body: { email, password },
      });
      if (!data.token || !data.expiresAt || !data.user?.id || !data.user.email || !data.user.role) {
        setProblemError(toApiProblemError(new Error('Incomplete login response from server.')));
        return;
      }
      writeSession({
        token: data.token,
        expiresAt: data.expiresAt,
        user: {
          id: data.user.id,
          email: data.user.email,
          role: data.user.role,
        },
      });
      await navigate('/');
    } catch (err) {
      setProblemError(toApiProblemError(err, 401));
    }
  }

  const fieldErrors = problemError?.fieldErrors() ?? {};

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-muted/40 px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">LeeTKOB</h1>
          <p className="text-sm text-muted">Constraint review for Accepted C++ lab submissions</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>Use your LeeTKOB email and password.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
              <ProblemAlert error={problemError} />

              <Field name="email" invalid={Boolean(fieldErrors.email)}>
                <FieldLabel>Email</FieldLabel>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="ta@example.edu"
                  value={email}
                  onValueChange={(value) => setEmail(value)}
                  required
                />
                {fieldErrors.email ? <FieldError>{fieldErrors.email}</FieldError> : null}
              </Field>

              <Field name="password" invalid={Boolean(fieldErrors.password)}>
                <FieldLabel>Password</FieldLabel>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onValueChange={(value) => setPassword(value)}
                  required
                />
                {fieldErrors.password ? <FieldError>{fieldErrors.password}</FieldError> : null}
              </Field>

              <Button type="submit" className="w-full" disabled={login.isPending}>
                {login.isPending ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
