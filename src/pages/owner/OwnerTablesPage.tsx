import { Table2 } from "lucide-react";
import { PlaceholderPage } from "../../components/PlaceholderPage";
import { Card, CardContent } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { tables } from "../../data/tables";

export function OwnerTablesPage() {
  return (
    <PlaceholderPage
      icon={Table2}
      title="Tables"
      subtitle="Floor plan and seating layout."
      phaseNote="Table editor, QR assignment and session linking arrive in a later phase."
      preview={
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {tables.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex flex-col items-center gap-1.5 pt-4 text-center">
                <span className="type-price text-2xl">{t.number}</span>
                <span className="type-caption">
                  {t.seats} seats · {t.area}
                </span>
                <StatusBadge status={t.status} />
              </CardContent>
            </Card>
          ))}
        </div>
      }
    />
  );
}
