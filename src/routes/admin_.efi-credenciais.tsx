import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const AdminEfiCredenciais = lazy(() => import("@/pages/AdminEfiCredenciais"));
export const Route = createFileRoute("/admin_/efi-credenciais")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/admin/efi-credenciais" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/admin/efi-credenciais" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><AdminEfiCredenciais /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
