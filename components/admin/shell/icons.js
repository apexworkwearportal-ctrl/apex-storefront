// Icon names used by lib/admin-nav.js -> lucide icons (already used across the admin, no new package).
import {
  LayoutGrid, Inbox, Printer, Box, Calculator, Shirt, Layers, FolderTree, SlidersHorizontal, Truck,
  Store, ShoppingCart, Tag, Globe, BarChart3, Users, Settings, Menu, Search, Bell,
} from "lucide-react";

const NAV_ICONS = {
  grid: LayoutGrid, inbox: Inbox, printer: Printer, box: Box, calc: Calculator, shirt: Shirt,
  layers: Layers, folder: FolderTree, sliders: SlidersHorizontal, truck: Truck, store: Store,
  cart: ShoppingCart, tag: Tag, globe: Globe, chart: BarChart3, users: Users, gear: Settings,
  menu: Menu, search: Search, bell: Bell,
};
export const navIcon = (name) => NAV_ICONS[name] || LayoutGrid;
