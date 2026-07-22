import { Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ComingSoon({
  icon: Icon,
  title,
  build,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  build: string;
  description: string;
}) {
  return (
    <div className="min-h-full flex items-center justify-center p-8">
      <div className="max-w-md text-center">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
          <Icon className="h-8 w-8 text-primary" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <div className="mt-2 inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
          <Construction className="h-3 w-3" />
          Available after {build}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{description}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          This feature will be available after the corresponding build is completed.
        </p>
        <div className="mt-6">
          <Button asChild variant="outline">
            <Link to="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
