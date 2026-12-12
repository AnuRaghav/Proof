import { BubbleTeaIcon, Bread01Icon, Coffee01Icon, GiftIcon, IceCreamIcon, PlusSignIcon, ShoppingBasket01Icon, ShoppingCart01Icon } from "@hugeicons/core-free-icons";
import type { Config } from "@/lib/api";

type ShopType = NonNullable<Config["type"]>;

export const shopTypeList: { id: ShopType; name: string; note: string; icon: typeof Bread01Icon }[] = [
  { id: "bakery", name: "Bakery", note: "Bread, bagels, pastry", icon: Bread01Icon },
  { id: "coffee", name: "Coffee shop", note: "Drinks, milk, pastry", icon: Coffee01Icon },
  { id: "dessert", name: "Dessert shop", note: "Ice cream, gelato", icon: IceCreamIcon },
  { id: "boba", name: "Boba shop", note: "Pearls, tea, milk", icon: BubbleTeaIcon },
  { id: "grocer", name: "Grocer or deli", note: "Produce, deli food", icon: ShoppingBasket01Icon },
  { id: "gift", name: "Gift shop", note: "Stock and staffing", icon: GiftIcon },
  { id: "cart", name: "Food cart", note: "Street food prep", icon: ShoppingCart01Icon },
  { id: "other", name: "Something else", note: "Tell us what you sell", icon: PlusSignIcon },
];

export const typeLabel = (type: Config["type"]) => shopTypeList.find((s) => s.id === type)?.name ?? "Bakery";
export const sheetWord = (type: Config["type"]) => (!type || type === "bakery" ? "Bake sheet" : "Prep sheet");
