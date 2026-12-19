import booking from '../assets/icons-3d/booking.webp?inline';
import crownBronze from '../assets/icons-3d/crown-bronze.webp?inline';
import crownGold from '../assets/icons-3d/crown-gold.webp?inline';
import crownSilver from '../assets/icons-3d/crown-silver.webp?inline';
import customer from '../assets/icons-3d/customer.webp?inline';
import invoice from '../assets/icons-3d/invoice.webp?inline';
import revenue from '../assets/icons-3d/revenue.webp?inline';
import service from '../assets/icons-3d/service.webp?inline';

const sources = {
  booking,
  'crown-bronze': crownBronze,
  'crown-gold': crownGold,
  'crown-silver': crownSilver,
  customer,
  invoice,
  revenue,
  service,
};

type Icon3DProps = {
  name: keyof typeof sources;
  size: number;
  className?: string;
};

export default function Icon3D({ name, size, className = '' }: Icon3DProps) {
  return (
    <img
      src={sources[name]}
      alt=""
      width={size}
      height={size}
      className={`block shrink-0 object-contain ${className}`}
    />
  );
}
