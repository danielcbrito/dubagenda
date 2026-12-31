import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClientePerfil = lazy(() => import("@/pages/ClientePerfil"));
export const Route = createFileRoute("/cliente_/perfil")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/perfil" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/perfil" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClientePerfil /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
