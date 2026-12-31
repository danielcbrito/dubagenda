import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteCupons = lazy(() => import("@/pages/ClienteCupons"));
export const Route = createFileRoute("/cliente_/cupons")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/cupons" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/cupons" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteCupons /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
