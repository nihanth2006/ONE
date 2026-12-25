import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import NewFloatingExpandableNavigation, { NewFloatingNavItem } from "./newFloatingExpandableNavigation";
import { activeNavKey, isNavHidden, navDefsForRole, navLiftFor, NavRole } from "@/services/newRoleNavigationRules";
import { useAppStore } from "@/store/useAppStore";
import { newBusinessChatService } from "@/services/newBusinessChatService";
import { newSupplierOpsService } from "@/services/newSupplierOpsService";
import { classifySupplierOrder } from "@/services/newSupplierOpsRules";
import { fetchShopRequests } from "@/services/newMfgRedesignService";

interface Props {
  role: NavRole;
}

/** Live (Supabase-backed) badge counts. Nothing is hard-coded; a failed read simply shows no badge. */
function useLiveBadges(role: NavRole) {
  const [unreadChats, setUnreadChats] = useState(0);
  const [supplierNew, setSupplierNew] = useState(0);
  useEffect(() => {
    if (role !== "manufacturer") return;
    let alive = true;
    const load = () => newBusinessChatService.getUnreadTotal().then((n) => alive && setUnreadChats(n)).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [role]);
  useEffect(() => {
    if (role !== "supplier") return;
    let alive = true;
    const load = async () => {
      const r = await newSupplierOpsService.listPurchaseOrders();
      if (alive && r.ok) setSupplierNew(r.data.filter((p) => classifySupplierOrder(p) === "NEW").length);
    };
    void load();
    const t = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [role]);
  // Shop owner badge: requests that need the shop owner's action (revision to answer, or stock to confirm). Read live from the database.
  const [shopPending, setShopPending] = useState(0);
  useEffect(() => {
    if (role !== "shop_owner") return;
    let alive = true;
    const load = () =>
      fetchShopRequests()
        .then((rows) => alive && setShopPending(rows.filter((r) => r.status === "REVISION_REQUESTED" || r.status === "DISPATCHED").length))
        .catch(() => {});
    void load();
    const t = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [role]);
  return { unreadChats, supplierNewOrders: supplierNew, shopPendingRequests: shopPending } as const;
}

/** Role-aware floating navigation. Rendered once per role layout so it appears on every applicable screen. */
export default function NewRoleNavigationOverlay({ role }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const customerUser = useAppStore((s) => s.customerUser);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === "admin");
  const badges = useLiveBadges(role);

  const defs = useMemo(() => navDefsForRole(role, { isAdmin }), [role, isAdmin]);
  const activeKey = activeNavKey(defs, pathname);

  const items: NewFloatingNavItem[] = defs.map((d) => ({
    key: d.key,
    label: d.label,
    icon: d.icon as any,
    activeIcon: d.activeIcon as any,
    active: d.key === activeKey,
    badgeCount: d.badge ? (badges as any)[d.badge] : undefined,
    onPress: () => {
      if (d.key !== activeKey) router.navigate(d.href as any);
    },
  }));

  return <NewFloatingExpandableNavigation items={items} hidden={isNavHidden(role, pathname)} collapseSignal={pathname} lift={navLiftFor(role, pathname)} />;
}
