import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const VerificarWhatsApp = lazy(() => import("@/pages/VerificarWhatsApp"));
export const Route = createFileRoute("/verificar-whatsapp")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/verificar-whatsapp" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/verificar-whatsapp" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><VerificarWhatsApp /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
