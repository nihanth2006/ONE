/**
 * Pure navigation definitions for the floating expandable navigation. Every href is an EXISTING route of the
 * role (the same destinations the previous tab bars used); nothing is invented here.
 */
export type NavRole = "customer" | "supplier" | "manufacturer" | "shop_owner";

export interface RoleNavDef {
  key: string;
  label: string;
  icon: string;
  activeIcon: string;
  href: string;
  /** true when the current pathname belongs to this destination */
  match: (pathname: string) => boolean;
  /** Only shown to admins (never exposed to other roles). */
  adminOnly?: boolean;
  /** Key of a live badge computed by the overlay (never a hard-coded number). */
  badge?: "supplierNewOrders" | "unreadChats" | "shopPendingRequests";
}

const exact = (base: string) => (p: string) => p === base || p === base + "/" || p === base + "/index";
const under = (...bases: string[]) => (p: string) => bases.some((b) => p === b || p.startsWith(b + "/"));
const norm = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);

const CUSTOMER: RoleNavDef[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home", href: "/customer/(tabs)", match: exact("/customer") },
  { key: "explore", label: "Explore pickles", icon: "search-outline", activeIcon: "search", href: "/customer/(tabs)/explore", match: under("/customer/explore", "/customer/product") },
  { key: "taste", label: "Taste matcher", icon: "sparkles-outline", activeIcon: "sparkles", href: "/customer/(tabs)/taste", match: under("/customer/taste", "/customer/taste-results", "/customer/taste-feedback") },
  { key: "wishlist", label: "Wishlist", icon: "heart-outline", activeIcon: "heart", href: "/customer/wishlist", match: under("/customer/wishlist") },
  { key: "orders", label: "My orders", icon: "receipt-outline", activeIcon: "receipt", href: "/customer/orders", match: under("/customer/orders", "/customer/order", "/customer/tracking", "/customer/returns", "/customer/complaints") },
  { key: "profile", label: "Profile", icon: "person-outline", activeIcon: "person", href: "/customer/(tabs)/profile", match: under("/customer/profile", "/customer/settings", "/customer/addresses", "/customer/support", "/customer/newCustomerAnalytics") },
];

const SUPPLIER: RoleNavDef[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home", href: "/supplier/(tabs)", match: exact("/supplier") },
  { key: "orders", label: "Orders", icon: "clipboard-outline", activeIcon: "clipboard", href: "/supplier/(tabs)/orders", match: under("/supplier/orders", "/supplier/order", "/supplier/newSupplierOrderDetail"), badge: "supplierNewOrders" },
  { key: "deliveries", label: "Deliveries", icon: "car-outline", activeIcon: "car", href: "/supplier/(tabs)/deliveries", match: under("/supplier/deliveries", "/supplier/dispatch", "/supplier/newDeliveryDetails", "/supplier/newManageDelivery") },
  { key: "chat", label: "Chat", icon: "chatbubbles-outline", activeIcon: "chatbubbles", href: "/supplier/newSupplierChatInbox", match: under("/supplier/newSupplierChatInbox", "/supplier/newDirectManufacturerChat") },
  { key: "more", label: "More", icon: "grid-outline", activeIcon: "grid", href: "/supplier/(tabs)/more", match: under("/supplier/more") },
];

const MANUFACTURER: RoleNavDef[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home", href: "/manufacturer/(tabs)", match: exact("/manufacturer") },
  { key: "workflow", label: "Workflow", icon: "git-network-outline", activeIcon: "git-network", href: "/manufacturer/(tabs)/newManufacturerSections", match: under("/manufacturer/newManufacturerSections") },
  { key: "inventory", label: "Inventory", icon: "cube-outline", activeIcon: "cube", href: "/manufacturer/(tabs)/newInventory", match: under("/manufacturer/newInventory") },
  { key: "chat", label: "Chat", icon: "chatbubbles-outline", activeIcon: "chatbubbles", href: "/manufacturer/(tabs)/newBusinessChat", match: under("/manufacturer/newBusinessChat"), badge: "unreadChats" },
  { key: "more", label: "More", icon: "grid-outline", activeIcon: "grid", href: "/manufacturer/(tabs)/more", match: under("/manufacturer/more") },
  {
    key: "admin",
    label: "Admin approvals",
    icon: "shield-checkmark-outline",
    activeIcon: "shield-checkmark",
    href: "/manufacturer/admin-approvals",
    adminOnly: true,
    match: (p) =>
      under("/manufacturer/admin-approvals", "/manufacturer/taste-approvals")(p) || p.startsWith("/manufacturer/newAdmin"),
  },
];

const SHOP_OWNER: RoleNavDef[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home", href: "/shop-owner/(tabs)", match: exact("/shop-owner") },
  { key: "marketplace", label: "Marketplace", icon: "storefront-outline", activeIcon: "storefront", href: "/shop-owner/(tabs)/newShopMarketplace", match: under("/shop-owner/newShopMarketplace", "/shop-owner/newShopPickleDetails", "/shop-owner/newRequestPickles") },
  { key: "requests", label: "My Requests", icon: "document-text-outline", activeIcon: "document-text", href: "/shop-owner/(tabs)/newShopMyRequests", match: under("/shop-owner/newShopMyRequests", "/shop-owner/newShopRequestDetails", "/shop-owner/newShopReceiveStock", "/shop-owner/newIncomingRequests", "/shop-owner/newMyOrders"), badge: "shopPendingRequests" },
  { key: "stock", label: "My Stock", icon: "cube-outline", activeIcon: "cube", href: "/shop-owner/(tabs)/newShopStock", match: under("/shop-owner/newShopStock", "/shop-owner/newShopDeliveryHistory", "/shop-owner/newPurchaseBills") },
  { key: "more", label: "More", icon: "menu-outline", activeIcon: "menu", href: "/shop-owner/(tabs)/newShopMore", match: under("/shop-owner/newShopMore", "/shop-owner/newMyShop", "/shop-owner/newShopNotifications", "/shop-owner/newShopSettings", "/shop-owner/newShopHelp") },
];

/** Screens that are full-screen flows or have a bottom composer, where the floating button would get in the way. */
const HIDDEN: Record<NavRole, string[]> = {
  customer: ["/customer/newSplashAnimation", "/customer/newLocationPermission", "/customer/checkout", "/customer/payment", "/customer/newPaymentSuccess", "/customer/order-confirmation", "/customer/newOrderReceipt"],
  supplier: ["/supplier/newDirectManufacturerChat"],
  manufacturer: ["/manufacturer/newManufacturerChatConversation", "/manufacturer/onboarding-status"],
  shop_owner: [],
};

/** Extra bottom offset (px) for screens that pin their own action bar to the bottom edge. */
const LIFT: Array<{ role: NavRole; prefix: string; lift: number }> = [{ role: "customer", prefix: "/customer/cart", lift: 84 }];

export function navLiftFor(role: NavRole, pathname: string): number {
  const p = norm(pathname);
  return LIFT.find((l) => l.role === role && (p === l.prefix || p.startsWith(l.prefix + "/")))?.lift ?? 0;
}

export function navDefsForRole(role: NavRole, opts: { isAdmin?: boolean } = {}): RoleNavDef[] {
  const base = role === "customer" ? CUSTOMER : role === "supplier" ? SUPPLIER : role === "manufacturer" ? MANUFACTURER : SHOP_OWNER;
  return base.filter((d) => !d.adminOnly || Boolean(opts.isAdmin));
}

export function isNavHidden(role: NavRole, pathname: string): boolean {
  const p = norm(pathname);
  return HIDDEN[role].some((h) => p === h || p.startsWith(h + "/"));
}

/** Returns the key of the destination that owns the pathname (first match), if any. */
export function activeNavKey(defs: RoleNavDef[], pathname: string): string | undefined {
  const p = norm(pathname);
  return defs.find((d) => d.match(p))?.key;
}
