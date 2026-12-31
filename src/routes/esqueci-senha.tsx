import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
export const Route = createFileRoute("/esqueci-senha")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/esqueci-senha" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/esqueci-senha" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ForgotPassword /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
