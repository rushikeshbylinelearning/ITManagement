import React, { useEffect, useState } from 'react';
import {
  Monitor,
  Keyboard,
  Mouse,
  Plug,
  Cpu,
  Package,
} from 'lucide-react';
import api from '@/services/api';
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Modal from '@/components/ui/Modal';
import '../styles/MyAssetGridPage.css';

const MyAssetGrid = ({ userName }) => {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);

  useEffect(() => {
    const fetchAssets = async () => {
      try {
        const response = await api.get(`/allocations?userName=${encodeURIComponent(userName)}`);
        setAssets(response.data || []);
      } catch {
        setError('Failed to load assets');
      } finally {
        setLoading(false);
      }
    };
    if (userName) fetchAssets();
  }, [userName]);

  const handleOpenModal = (asset) => {
    setSelectedAsset(asset);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setSelectedAsset(null);
  };

  const getIcon = (type = '') => {
    const key = type.toLowerCase();
    const cls = 'h-8 w-8';
    if (key.includes('monitor')) return <Monitor className={cls} aria-hidden />;
    if (key.includes('keyboard')) return <Keyboard className={cls} aria-hidden />;
    if (key.includes('mouse')) return <Mouse className={cls} aria-hidden />;
    if (key.includes('ups')) return <Plug className={cls} aria-hidden />;
    if (key.includes('cpu') || key.includes('computer')) return <Cpu className={cls} aria-hidden />;
    return <Package className={cls} aria-hidden />;
  };

  const getAssetClass = (type = '') => {
    const key = type.toLowerCase();
    if (key.includes('monitor')) return 'monitor';
    if (key.includes('cpu') || key.includes('computer')) return 'computer';
    if (key.includes('keyboard')) return 'keyboard';
    if (key.includes('mouse')) return 'mouse';
    if (key.includes('ups')) return 'ups';
    return 'other';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-8">
        <Spinner />
        <span className="text-sm text-gray-600">Loading Assets...</span>
      </div>
    );
  }

  if (error) return <Banner severity="error">{error}</Banner>;

  if (assets.length === 0) {
    return (
      <p className="mt-8 text-center text-lg text-gray-600">No assets assigned yet.</p>
    );
  }

  return (
    <>
      <div className="asset-grid-container grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
        {assets.map((asset, index) => {
          const type = asset?.Asset_Type || 'Other';
          const assetClass = getAssetClass(type);
          return (
            <div
              key={index}
              className={`asset-card ${assetClass} cursor-pointer rounded-lg bg-white shadow-md`}
              onClick={() => handleOpenModal(asset)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && handleOpenModal(asset)}
              title={type}
            >
              <div className="asset-card-icon">{getIcon(type)}</div>
              <div className="asset-card-content">
                <div className="asset-card-title">{type}</div>
                <div className="asset-card-detail">Brand: {asset?.Brand || 'N/A'}</div>
                <div className="asset-card-detail">Model: {asset?.Model || 'N/A'}</div>
                <div className="asset-card-detail">Status: {asset?.Status || 'Unknown'}</div>
                <div className="asset-card-detail">Serial No: {asset?.Serial_Number || '—'}</div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={handleCloseModal}
        title={selectedAsset?.Asset_Type || 'Device Details'}
      >
        {selectedAsset ? (
          <div className="space-y-2 text-sm text-gray-800">
            <p><strong>Brand:</strong> {selectedAsset.Brand || 'N/A'}</p>
            <p><strong>Model:</strong> {selectedAsset.Model || 'N/A'}</p>
            <p><strong>Status:</strong> {selectedAsset.Status || 'N/A'}</p>
            <p><strong>Serial No:</strong> {selectedAsset.Serial_Number || '—'}</p>
          </div>
        ) : null}
      </Modal>
    </>
  );
};

export default MyAssetGrid;
