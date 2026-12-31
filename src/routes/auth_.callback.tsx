import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const AuthCallback = lazy(() => import("@/pages/AuthCallback"));
export const Route = createFileRoute("/auth_/callback")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/auth/callback" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/auth/callback" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><AuthCallback /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
