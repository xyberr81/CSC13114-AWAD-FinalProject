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
import { ThemeButton } from '~/components/ui/theme-button';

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
    <main className="relative flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <ThemeButton className="absolute top-4 right-4 sm:top-5 sm:right-6" />
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-[1px] bg-danger" aria-hidden="true" />
            <span className="text-base font-bold tracking-tight text-foreground">LeeTKOB</span>
          </div>
          <p className="text-sm text-muted">
            Line-level constraint review for Accepted C++ submissions.
          </p>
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
                  placeholder="ta@leetkob.local"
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
