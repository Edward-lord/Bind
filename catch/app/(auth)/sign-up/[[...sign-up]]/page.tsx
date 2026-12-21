import { SignUp } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";

// Création de compte uniquement via le lien d'invitation (mode « sur invitation » à régler dans Clerk).
export default function Page() {
  return <SignUp appearance={clerkAppearance} />;
}
