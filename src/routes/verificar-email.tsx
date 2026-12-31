import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const EmailVerification = lazy(() => import("@/pages/EmailVerification"));
export const Route = createFileRoute("/verificar-email")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/verificar-email" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/verificar-email" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><EmailVerification /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
