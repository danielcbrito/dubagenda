import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteIndicacoes = lazy(() => import("@/pages/ClienteIndicacoes"));
export const Route = createFileRoute("/cliente_/indicacoes")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/indicacoes" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/indicacoes" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteIndicacoes /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
