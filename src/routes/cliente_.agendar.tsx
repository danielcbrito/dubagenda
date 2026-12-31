import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteAgendar = lazy(() => import("@/pages/ClienteAgendar"));
export const Route = createFileRoute("/cliente_/agendar")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/agendar" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/agendar" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteAgendar /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
