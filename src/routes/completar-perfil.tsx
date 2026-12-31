import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const CompletarPerfil = lazy(() => import("@/pages/CompletarPerfil"));
export const Route = createFileRoute("/completar-perfil")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/completar-perfil" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/completar-perfil" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><CompletarPerfil /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
