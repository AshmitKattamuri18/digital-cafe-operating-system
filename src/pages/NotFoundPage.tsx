import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { buttonVariants } from "../components/ui/Button";
import { EmptyState } from "../components/ui/States";

export function NotFoundPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon={Compass}
          title="Page not found"
          message="This table doesn't exist on our floor plan. Let's get you back to familiar ground."
        />
        <div className="mt-4 flex justify-center">
          <Link to="/" className={buttonVariants({ variant: "primary", size: "md" })}>
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
