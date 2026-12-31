import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const EscolherVerificacao = lazy(() => import("@/pages/EscolherVerificacao"));
export const Route = createFileRoute("/escolher-verificacao")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/escolher-verificacao" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/escolher-verificacao" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><EscolherVerificacao /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
