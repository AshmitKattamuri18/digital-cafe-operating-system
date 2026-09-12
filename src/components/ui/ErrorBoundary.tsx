import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { Card, CardContent } from "./Card";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/* Last-resort catcher: an unexpected render crash becomes a branded retry
   screen instead of a blank page. Never shows stack traces. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6" role="alert">
        <Card className="w-full max-w-md text-center">
          <CardContent className="flex flex-col items-center gap-3 pt-8 pb-8">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-error-bg text-error">
              <AlertTriangle className="size-6" aria-hidden />
            </span>
            <h1 className="type-page-title">Something went wrong.</h1>
            <p className="type-body text-muted">
              The page hit an unexpected error. Your tables, orders and bills are safe in demo state.
            </p>
            <Button
              variant="primary"
              size="lg"
              className="mt-1 w-full"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
}
