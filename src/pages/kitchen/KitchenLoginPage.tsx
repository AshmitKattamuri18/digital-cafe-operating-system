import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CookingPot, Eye, EyeOff, Loader2, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useKitchen } from '../../store/kitchen';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

/** Kitchen sign-in. Credentials are verified against the backend via POST /api/auth/login.
 *  The kitchen mock staff data is kept by useKitchen() separately for operational state. */
export function KitchenLoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { login } = auth;
  const kitchenLogin = useKitchen().login;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (auth.authenticated && auth.role === 'KITCHEN') return <Navigate to="/kitchen/dashboard" replace />;

  const handleSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your kitchen email and password.');
      return;
    }
    setError(null);
    setBusy(true);
    login(email, password, 'KITCHEN').then((ok) => {
      setBusy(false);
      if (ok) {
        // Sync the kitchen mock store so operational data (tickets, requests) stays available.
        kitchenLogin(email, password);
        void navigate('/kitchen/dashboard', { replace: true });
      } else {
        setError(auth.error ?? 'Invalid credentials.');
      }
    });
  };

  return (
    <div className="flex min-h-svh items-center justify-center bg-espresso-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-caramel-500 text-espresso-900">
            <CookingPot className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-lg leading-tight font-semibold text-amber-50">Brew &amp; Bean</p>
            <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-amber-50/60 uppercase">
              Kitchen operations
            </p>
          </div>
        </div>

        <Card className="border-transparent">
          <CardHeader>
            <CardTitle className="type-section-heading">Kitchen sign-in</CardTitle>
            <CardDescription>Shift login for kitchen staff. Demo only — no real authentication yet.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3"
              noValidate={false}
              aria-label="Kitchen sign in"
            >
              <Input
                label="Email"
                type="email"
                autoComplete="username"
                placeholder="kitchen@cafe.demo"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
              />
              <div className="flex flex-col gap-1.5">
                <div className="relative">
                  <Input
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                    }}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowPassword((v) => !v);
                    }}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 bottom-1 flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-cream-100 hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-error-bg px-3 py-2.5 text-[0.8125rem] font-medium text-error"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {error}
                </p>
              )}

              <Button variant="primary" size="lg" type="submit" disabled={busy} className="mt-1 w-full">
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {busy ? "Signing in…" : "Sign in"}
              </Button>

              <p className="type-caption rounded-xl bg-cream-100 px-3 py-2">
                Demo credentials — email <span className="font-mono font-semibold">kitchen@cafe.demo</span>, password{" "}
                <span className="font-mono font-semibold">kitchen123</span>
              </p>

              <Link to="/" className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline">
                Back to café home
              </Link>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
