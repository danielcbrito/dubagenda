import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteBarbearia = lazy(() => import("@/pages/ClienteBarbearia"));
export const Route = createFileRoute("/cliente_/barbearia")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/barbearia" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/barbearia" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteBarbearia /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
