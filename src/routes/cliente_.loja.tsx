import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper, StoreMaintenanceGate } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteLoja = lazy(() => import("@/pages/ClienteLoja"));
export const Route = createFileRoute("/cliente_/loja")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/loja" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/loja" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><StoreMaintenanceGate><ClienteLoja /></StoreMaintenanceGate></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
