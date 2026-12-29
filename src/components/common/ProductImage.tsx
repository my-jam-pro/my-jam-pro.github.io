import React, { useState, useEffect } from 'react';
import { resolveProductImage, matchPlaceholderKey } from '../../utils/productImageResolver';
import { getPlaceholderDataUri } from '../../constants/productPlaceholders';

export interface ProductImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string | null;
  name: string;
  category?: string;
  aspect?: 'square' | 'video' | 'auto' | '4/3';
  showCategoryBadge?: boolean;
  size?: number | string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  name,
  category,
  alt,
  aspect = 'square',
  showCategoryBadge = false,
  size,
  className = '',
  style,
  ...rest
}) => {
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Reset error state when src changes
  useEffect(() => {
    setHasError(false);
    setIsLoading(true);
  }, [src]);

  // Resolve image or smart offline SVG placeholder
  const resolved = resolveProductImage(name, category, hasError ? null : src);
  const finalSrc = resolved.url;
  const isSvgPlaceholder = resolved.isPlaceholder || hasError;

  // Aspect ratio styling
  const aspectClass = 
    aspect === 'square' ? 'aspect-square' :
    aspect === 'video' ? 'aspect-video' :
    aspect === '4/3' ? 'aspect-[4/3]' : '';

  const sizeStyle = size 
    ? (typeof size === 'number' ? { width: `${size}px`, height: `${size}px` } : { width: size, height: size })
    : {};

  return (
    <div 
      className={`relative overflow-hidden flex items-center justify-center bg-slate-950 border border-slate-800/80 rounded-2xl select-none ${aspectClass} ${className}`}
      style={{ ...sizeStyle, ...style }}
    >
      <img
        src={finalSrc}
        alt={alt || name}
        loading="lazy"
        onLoad={() => setIsLoading(false)}
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        className={`w-full h-full object-cover transition-all duration-300 ${
          isSvgPlaceholder ? 'p-0.5' : 'hover:scale-105'
        }`}
        style={{ opacity: isLoading && !isSvgPlaceholder ? 0.6 : 1 }}
        referrerPolicy="no-referrer"
        crossOrigin="anonymous"
        {...rest}
      />

      {/* Optional Top Category Badge */}
      {showCategoryBadge && resolved.badge && (
        <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-lg text-[9px] font-black bg-slate-950/85 text-amber-300 border border-amber-500/30 backdrop-blur-sm pointer-events-none shadow-sm">
          {resolved.badge}
        </span>
      )}
    </div>
  );
};
export default ProductImage;
