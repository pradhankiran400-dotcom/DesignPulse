import { Card, CardContent } from "@/components/ui/card";

export function FeedSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading reviews">
      {[0, 1, 2].map((item) => (
        <Card key={item}>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
              <div className="space-y-2">
                <div className="h-3 w-32 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-20 animate-pulse rounded bg-muted" />
              </div>
            </div>
            <div className="flex gap-2">
              <div className="h-5 w-28 animate-pulse rounded-md bg-muted" />
              <div className="h-5 w-16 animate-pulse rounded-md bg-muted" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-full animate-pulse rounded bg-muted" />
              <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <div className="h-7 w-32 animate-pulse rounded-md bg-muted" />
              <div className="flex gap-2">
                <div className="h-7 w-7 animate-pulse rounded-md bg-muted" />
                <div className="h-7 w-7 animate-pulse rounded-md bg-muted" />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
