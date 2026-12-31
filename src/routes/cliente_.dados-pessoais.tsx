import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteDadosPessoais = lazy(() => import("@/pages/ClienteDadosPessoais"));
export const Route = createFileRoute("/cliente_/dados-pessoais")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/dados-pessoais" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/dados-pessoais" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteDadosPessoais /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
