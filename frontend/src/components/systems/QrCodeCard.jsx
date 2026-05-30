import React, { useRef } from 'react';
import { Download, Printer, RefreshCw, QrCode } from 'lucide-react';

function getApiBase() {
  return import.meta.env.DEV ? 'http://localhost:5001/api' : 'https://itmanagement.bylinelms.com/api';
}

function QrCodeCard({ system, onRegenerate, regenerating = false }) {
  const printRef = useRef(null);
  const qrImageUrl = `${getApiBase()}/systems/${system._id}/qr`;

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = qrImageUrl;
    link.download = `${system.systemId}-qr.png`;
    link.setAttribute('crossOrigin', 'use-credentials');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handlePrint = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html><head><title>${system.systemId} QR</title></head>
      <body style="display:flex;flex-direction:column;align-items:center;font-family:sans-serif;padding:24px;">
        <h2>${system.systemId}</h2>
        <img src="${qrImageUrl}" width="280" height="280" crossorigin="use-credentials" />
        <p>Scan to view asset details</p>
      </body></html>
    `);
    win.document.close();
    win.onload = () => win.print();
  };

  return (
    <div className="qr-code-card rounded-lg border border-gray-200 bg-white shadow-sm" ref={printRef}>
      <div className="p-4">
        <div className="mb-4 flex items-center gap-2">
          <QrCode className="h-5 w-5 text-[#D32F2F]" aria-hidden />
          <h3 className="text-base font-semibold text-gray-900">Asset QR</h3>
        </div>

        <div className="qr-code-card__image-wrap flex justify-center rounded-lg border border-gray-200 bg-[#fafafa] p-4">
          <img
            src={qrImageUrl}
            alt={`QR code for ${system.systemId}`}
            width={200}
            height={200}
            className="block"
            crossOrigin="use-credentials"
          />
        </div>

        <p className="mt-2 block text-center text-xs text-gray-500">
          Scan to open asset profile
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            title="Download PNG"
            className="rounded p-2 text-[#D32F2F] hover:bg-red-50"
          >
            <Download className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={handlePrint}
            title="Print label"
            className="rounded p-2 text-[#D32F2F] hover:bg-red-50"
          >
            <Printer className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onRegenerate}
            title="Regenerate QR"
            disabled={regenerating}
            className="rounded p-2 text-[#D32F2F] hover:bg-red-50 disabled:opacity-40"
          >
            <RefreshCw className={`h-5 w-5 ${regenerating ? 'animate-spin' : ''}`} aria-hidden />
          </button>
        </div>

        {system.qrCode?.detailUrl ? (
          <p className="mt-2 break-all text-xs text-gray-500">{system.qrCode.detailUrl}</p>
        ) : null}
      </div>
    </div>
  );
}

export default QrCodeCard;
