import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const EscolherBarbearia = lazy(() => import("@/pages/EscolherBarbearia"));
export const Route = createFileRoute("/escolher-barbearia")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/escolher-barbearia" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/escolher-barbearia" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><EscolherBarbearia /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
