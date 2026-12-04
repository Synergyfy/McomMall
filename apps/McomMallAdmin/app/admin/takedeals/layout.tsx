import { TakedealsNav } from './components/TakedealsNav';

export default function TakedealsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <TakedealsNav />
      {children}
    </div>
  );
}
