import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteSeguranca = lazy(() => import("@/pages/ClienteSeguranca"));
export const Route = createFileRoute("/cliente_/seguranca")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/seguranca" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/seguranca" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteSeguranca /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
