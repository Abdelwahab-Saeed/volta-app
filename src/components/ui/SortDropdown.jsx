import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChevronDown } from "lucide-react"

/**
 * Product list order. "default" is the order set in the dashboard (the API's own order); the other two
 * sort by the price after discount.
 */
const SORT_OPTIONS = ['default', 'price_asc', 'price_desc'];

export function SortDropdown({ value = 'default', onChange }) {
  const { t } = useTranslation();

  const labels = {
    default: t('products_page.sort_default'),
    price_asc: t('products_page.sort_price_asc'),
    price_desc: t('products_page.sort_price_desc'),
  };

  return (
    <DropdownMenu>
      {/* The trigger renders its own <button>. Nesting another one inside it
          is invalid HTML and breaks keyboard and screen-reader behaviour, so
          the styling goes on the trigger itself. */}
      <DropdownMenuTrigger className="flex min-w-44 sm:min-w-52 items-center justify-between gap-6 rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-700 transition-colors hover:bg-slate-50">
        <span>{labels[value] ?? labels.default}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 text-slate-500" />
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-56">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {SORT_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {labels[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
