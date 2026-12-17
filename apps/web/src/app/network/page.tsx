import EconomyWorld from "@/components/economy/EconomyWorld";
import Link from "next/link";

export default function NetworkPage() {
  return (
    <>
      <nav className="workspace-network-nav" aria-label="Product navigation">
        <Link href="/">← Workspace</Link>
        <span>Local test network</span>
      </nav>
      <EconomyWorld />
    </>
  );
}
