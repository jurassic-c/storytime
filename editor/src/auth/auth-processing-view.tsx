type AuthProcessingViewProps = {
  title: string;
  description?: string;
};

export function AuthProcessingView({ title, description }: AuthProcessingViewProps) {
  return (
    <div className="py-8 text-center">
      <div className="auth-spinner mx-auto mb-4" aria-hidden="true" />
      <p className="text-lg font-medium leading-none">{title}</p>
      {description ? (
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}