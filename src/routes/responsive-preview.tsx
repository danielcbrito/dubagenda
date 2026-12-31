import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ResponsivePreview = lazy(() => import("@/pages/ResponsivePreview"));
export const Route = createFileRoute("/responsive-preview")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/responsive-preview" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/responsive-preview" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ResponsivePreview /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
