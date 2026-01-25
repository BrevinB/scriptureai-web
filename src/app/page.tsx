import { redirect } from 'next/navigation';

export default function HomePage() {
  // Redirect to chat (main) page
  // Auth check happens in the (main) layout
  redirect('/chat');
}
