import React, { useState, useEffect } from 'react';
import { imageCacheService } from '../services/imageCacheService';
import { imageCacheManager } from '../utils/imageCompressor';
import { resolveProductImage } from '../utils/productImageResolver';

interface CachedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  aspect?: 'square' | 'video' | 'auto' | '4/3';
  productId?: string;
  updatedAt?: any;
  category?: string;
}

export const CachedImage: React.FC<CachedImageProps> = ({
  src,
  alt,
  aspect = 'square',
  productId,
  updatedAt,
  category,
  className = '',
  style,
  ...props
}) => {
  const [displaySrc, setDisplaySrc] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setHasError(false);

    if (!src || src.trim().length === 0) {
      const fallback = resolveProductImage(alt, category, null);
      setDisplaySrc(fallback.url);
      setIsLoading(false);
      return;
    }

    const loadCached = async () => {
      try {
        const pId = productId || src;
        // 1. Try reading from imageCacheService (IndexedDB WebP persistent cache)
        const cachedUrl = await imageCacheService.getImage(pId, src, updatedAt);
        if (isMounted) {
          setDisplaySrc(cachedUrl);
          setIsLoading(false);
        }
      } catch (err) {
        // Fallback to direct src
        if (isMounted) {
          setDisplaySrc(src);
          setIsLoading(false);
        }
      }
    };

    loadCached();

    return () => {
      isMounted = false;
    };
  }, [src, alt, category]);

  // Aspect ratio styling mapping
  const aspectClass = 
    aspect === 'square' ? 'aspect-square' :
    aspect === 'video' ? 'aspect-video' :
    aspect === '4/3' ? 'aspect-[4/3]' : '';

  const handleError = () => {
    setHasError(true);
    setIsLoading(false);
    const fallback = resolveProductImage(alt, category, null);
    setDisplaySrc(fallback.url);
  };

  return (
    <div className={`overflow-hidden relative flex items-center justify-center bg-navy-950/20 dark:bg-white/5 border border-white/5 rounded-2xl ${aspectClass} ${className}`} style={style}>
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={alt}
          onLoad={() => setIsLoading(false)}
          onError={handleError}
          className="w-full h-full object-cover transition-all duration-300"
          style={{ opacity: isLoading ? 0.4 : 1 }}
          referrerPolicy="no-referrer"
          {...props}
        />
      ) : (
        <img
          src={resolveProductImage(alt, category, null).url}
          alt={alt}
          className="w-full h-full object-cover p-1"
        />
      )}
      {isLoading && (
        <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
          <div className="w-5 h-5 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
};
