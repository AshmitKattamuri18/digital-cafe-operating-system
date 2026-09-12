import { ScrollText } from "lucide-react";
import { PlaceholderPage } from "../../components/PlaceholderPage";
import { Card, CardContent } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatINR } from "../../lib/utils";
import { orders } from "../../data/orders";

export function OwnerOrdersPage() {
  return (
    <PlaceholderPage
      icon={ScrollText}
      title="Orders"
      subtitle="Every order across the floor, newest first."
      phaseNote="Filters, search and order detail arrive in the orders phase."
      preview={
        <div className="flex flex-col gap-2">
          {orders.map((o) => (
            <Card key={o.id}>
              <CardContent className="flex items-center justify-between gap-3 pt-3 pb-3">
                <div className="min-w-0">
                  <p className="type-card-title">
                    Order {o.id.replace("ord-", "#")} · Table {o.tableId.replace("t-0", "T").replace("t-", "T")}
                  </p>
                  <p className="type-caption">
                    {o.items.length} items · {formatINR(o.total)}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </CardContent>
            </Card>
          ))}
        </div>
      }
    />
  );
}
