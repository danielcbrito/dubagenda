import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClienteAssinar = lazy(() => import("@/pages/ClienteAssinar"));
export const Route = createFileRoute("/cliente_/assinar")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/assinar" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/assinar" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClienteAssinar /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
