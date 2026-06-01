interface TeamLogoProps {
  logo: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function TeamLogo({ logo, name, size = 'md' }: TeamLogoProps) {
  const sizeClasses = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };

  return (
    <img
      src={logo}
      alt={name}
      className={`${sizeClasses[size]} object-contain`}
      loading="lazy"
    />
  );
}
