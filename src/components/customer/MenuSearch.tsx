import { Search, X } from "lucide-react";

interface MenuSearchProps {
  value: string;
  onChange: (value: string) => void;
}

/* Live menu search with a clear control. Filtering itself happens in the
   page so search, category and diet filters compose. */
export function MenuSearch({ value, onChange }: MenuSearchProps) {
  return (
    <div role="search" className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
      />
      <label htmlFor="menu-search" className="sr-only">
        Search the menu
      </label>
      <input
        id="menu-search"
        type="search"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder="Search menu…"
        autoComplete="off"
        className="h-11 w-full rounded-2xl border border-border bg-card pr-11 pl-10 text-[0.9375rem] text-foreground shadow-xs placeholder:text-muted/70 hover:border-espresso-500/60 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-xl text-muted transition-colors hover:bg-cream-100 hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
