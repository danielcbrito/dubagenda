import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClientePagamento = lazy(() => import("@/pages/ClientePagamento"));
export const Route = createFileRoute("/cliente_/pagamento")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/pagamento" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/pagamento" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClientePagamento /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
