import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteAvaliacoes = lazy(() => import("@/pages/ClienteAvaliacoes"));
export const Route = createFileRoute("/cliente_/avaliacoes")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/avaliacoes" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/avaliacoes" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteAvaliacoes /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
