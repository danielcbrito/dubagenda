import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const Login = lazy(() => import("@/pages/Login"));
export const Route = createFileRoute("/login")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/login" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/login" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><Login /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
