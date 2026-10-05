import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { get } from "../../lib/api";
import { useCustomerSession } from "../../hooks/useCustomerSession";

type Table = {
  tableNumber: number;
  status: string;
};

type TablesResponse = {
  success: boolean;
  message: string;
  tables: Table[];
  count: number;
};

export function CustomerHomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { startTableSession } = useCustomerSession();

  const qrToken = (searchParams.get("qr") ?? "").trim();

  const [tables, setTables] = React.useState<Table[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selecting, setSelecting] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // QR/hash customers continue directly to the menu.
    if (qrToken) {
      navigate(
        {
          pathname: "/customer/menu",
          search: `?qr=${encodeURIComponent(qrToken)}`,
        },
        { replace: true }
      );
      return;
    }

    let cancelled = false;

    async function loadTables() {
      try {
        setLoading(true);
        setError(null);

        const response = await get<TablesResponse>(
          "/api/customer/tables"
        );

        if (!cancelled) {
          setTables(response.tables ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load available tables."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadTables();

    return () => {
      cancelled = true;
    };
  }, [qrToken, navigate]);

  async function selectTable(tableNumber: number) {
    try {
      setSelecting(tableNumber);
      setError(null);

      const success = await startTableSession(tableNumber);

      if (!success) {
        setSelecting(null);
        return;
      }

      navigate("/customer/menu", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to select this table."
      );
      setSelecting(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold">Select Your Table</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose an available table to start your dining session.
        </p>
      </div>

      {loading && (
        <div className="py-12 text-center">
          <p>Loading available tables...</p>
        </div>
      )}

      {!loading && error && (
        <div className="mb-6 rounded-lg border border-red-300 bg-red-50 p-4 text-center text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && tables.length === 0 && (
        <div className="rounded-lg border p-8 text-center">
          <h2 className="font-semibold">No tables available</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Please wait for a table to become available.
          </p>
        </div>
      )}

      {!loading && tables.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {tables.map((table) => {
            const isSelecting = selecting === table.tableNumber;

            return (
              <button
                key={table.tableNumber}
                type="button"
                disabled={selecting !== null}
                onClick={() => void selectTable(table.tableNumber)}
                className="rounded-xl border p-6 text-center transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="text-2xl font-bold">
                  {String(table.tableNumber).padStart(2, "0")}
                </div>

                <div className="mt-2 text-sm text-muted-foreground">
                  {isSelecting ? "Starting..." : "Available"}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </main>
  );
}
