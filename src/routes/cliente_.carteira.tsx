import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteCarteira = lazy(() => import("@/pages/ClienteCarteira"));
export const Route = createFileRoute("/cliente_/carteira")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/carteira" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/carteira" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteCarteira /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
