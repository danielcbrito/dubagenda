import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const AdminFixCoordinates = lazy(() => import("@/pages/AdminFixCoordinates"));
export const Route = createFileRoute("/admin_/fix-coordinates")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/admin/fix-coordinates" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/admin/fix-coordinates" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><AdminFixCoordinates /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
