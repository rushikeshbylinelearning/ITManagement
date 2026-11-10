import { useState, useMemo } from 'react';
import {
  Modal,
  Button,
  Input,
  Badge,
  Spinner,
  Select,
} from '@/components/ui';
import { Upload, Download, AlertCircle, CheckCircle, XCircle } from 'lucide-react';
import { inventoryAPI } from '@/services/api';

/**
 * Multi-step Excel import wizard
 */
export function ImportWizard({ isOpen, onClose, onSuccess }) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState([]);
  const [totalRows, setTotalRows] = useState(0);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [missingIdCount, setMissingIdCount] = useState(0);
  const [duplicatePolicy, setDuplicatePolicy] = useState('skip');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [autoGenerateIds, setAutoGenerateIds] = useState(false);
  const [idGenerationYear, setIdGenerationYear] = useState(new Date().getFullYear() % 100);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a file');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await inventoryAPI.bulkImportPreview(formData);
      
      setPreview(response.data.preview || []);
      setTotalRows(response.data.totalRows || 0);
      setDuplicateCount(response.data.duplicateCount || 0);
      setMissingIdCount(response.data.missingIdCount || 0);
      setStep(2);
    } catch (err) {
      console.error('Upload error:', err);
      setError(err.response?.data?.msg || 'Failed to upload file');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await inventoryAPI.bulkImportConfirm({
        items: preview,
        duplicatePolicy: replaceExisting ? 'skip' : duplicatePolicy,
        replaceExisting,
        autoGenerateIds,
        idGenerationYear: parseInt(idGenerationYear, 10),
      });

      setImportResult(response.data);
      setStep(3);
    } catch (err) {
      console.error('Import error:', err);
      setError(err.response?.data?.msg || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const response = await inventoryAPI.downloadTemplate();
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'IT-Inventory-Template.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Template download error:', err);
      setError('Failed to download template');
    }
  };

  const handleReset = () => {
    setStep(1);
    setFile(null);
    setPreview([]);
    setTotalRows(0);
    setDuplicateCount(0);
    setMissingIdCount(0);
    setDuplicatePolicy('skip');
    setReplaceExisting(false);
    setAutoGenerateIds(false);
    setImportResult(null);
    setError(null);
  };

  // Duplicates first so they are visible without scrolling
  const sortedPreview = useMemo(() => {
    return [...preview].sort((a, b) => {
      const aDup = a.isDuplicate ? 0 : 1;
      const bDup = b.isDuplicate ? 0 : 1;
      if (aDup !== bDup) return aDup - bDup;
      return (a.row || 0) - (b.row || 0);
    });
  }, [preview]);

  const duplicateItems = useMemo(
    () => preview.filter((item) => item.isDuplicate),
    [preview]
  );

  const deviceTypesInFile = useMemo(() => {
    const types = new Set();
    preview.forEach((item) => {
      if (item.device) types.add(String(item.device).trim());
    });
    return [...types].sort();
  }, [preview]);

  const describeDuplicate = (item) => {
    const parts = [];
    if (item.duplicateOf?.deviceType) {
      parts.push(
        `already exists as ${item.duplicateOf.deviceType}` +
          (item.duplicateOf.bylineDeviceId
            ? ` (${item.duplicateOf.bylineDeviceId})`
            : item.duplicateOf.serialNumber
              ? ` (serial ${item.duplicateOf.serialNumber})`
              : '')
      );
    }
    if (item.fileDuplicateWith?.length) {
      const peers = item.fileDuplicateWith
        .map((peer) => `${peer.device || 'item'} row ${peer.row}`)
        .join(', ');
      parts.push(`also in file as ${peers}`);
    }
    if (!parts.length && item.duplicateMatchedOn) {
      parts.push(`matched on ${item.duplicateMatchedOn}`);
    }
    return parts.join(' · ');
  };

  const handleComplete = () => {
    handleReset();
    onSuccess?.();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import from Excel"
      size="xl"
    >
      <div className="space-y-6">
        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-4">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-medium ${
                  s === step
                    ? 'bg-blue-600 text-white'
                    : s < step
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {s < step ? <CheckCircle className="w-5 h-5" /> : s}
              </div>
              {s < 3 && (
                <div
                  className={`w-16 h-1 mx-2 ${
                    s < step ? 'bg-green-600' : 'bg-gray-200'
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: File Upload */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="bg-blue-50 p-4 rounded-lg space-y-2">
              <p className="text-sm text-blue-800">
                Upload an Excel file (.xlsx or .xls) containing your inventory data.
                The file can have multiple worksheets for different device types.
              </p>
              <div className="text-xs text-blue-700 space-y-1">
                <p className="font-medium">Column Name Matching:</p>
                <p>
                  Column headers are matched flexibly (case-insensitive, spaces and dots removed).
                </p>
                <p>
                  Examples: "Serial No.", "Serial No", "SerialNo", and "Serial Number" all match.
                </p>
                <p className="font-medium mt-2">Byline Device ID Format:</p>
                <p>
                  BYL/[PREFIX]/[YY]/[NN]+ (e.g., BYL/SC/26/01, BYL/KB/26/99, BYL/CPU/26/100)
                </p>
                <p>
                  Sequence expands beyond 99 as needed. Existing IDs are preserved exactly.
                </p>
              </div>
            </div>

            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
              <Upload className="w-12 h-12 mx-auto text-gray-400 mb-4" />
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
                id="file-upload"
              />
              <label
                htmlFor="file-upload"
                className="cursor-pointer text-blue-600 hover:text-blue-700 font-medium"
              >
                Choose a file
              </label>
              {file && (
                <p className="mt-2 text-sm text-gray-600">
                  Selected: {file.name}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={handleDownloadTemplate}
              >
                Download Template
              </Button>
              <Button
                onClick={handleUpload}
                disabled={!file || loading}
                icon={loading ? <Spinner size="sm" /> : <Upload className="w-4 h-4" />}
              >
                Upload & Preview
              </Button>
            </div>

            {error && (
              <div className="bg-red-50 p-3 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Preview & Configure */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-600">
                <strong>{totalRows}</strong> rows found
                {duplicateCount > 0 && (
                  <span className="text-amber-600 ml-2">
                    {duplicateCount} duplicates
                  </span>
                )}
                {missingIdCount > 0 && (
                  <span className="text-blue-600 ml-2">
                    {missingIdCount} missing IDs
                  </span>
                )}
              </div>
            </div>

            {duplicateItems.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <p className="text-sm font-medium text-amber-900 mb-2">
                  Repeated serial numbers — and which item they belong to:
                </p>
                <ul className="space-y-2 max-h-36 overflow-y-auto">
                  {duplicateItems.map((item) => (
                    <li
                      key={`dup-${item.row}-${item.serialNumber || item.bylineDeviceId}`}
                      className="text-sm text-amber-900 rounded-md bg-white/70 border border-amber-100 px-2.5 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium">Row {item.row}</span>
                        <Badge variant="info">{item.device || 'Unknown item'}</Badge>
                        <span>
                          Serial:{' '}
                          <span className="font-mono font-semibold">
                            {item.serialNumber || '—'}
                          </span>
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-amber-800">
                        {describeDuplicate(item) || 'Duplicate detected'}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Preview Table */}
            <div className="border rounded-lg overflow-hidden max-h-64 overflow-y-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Row
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Byline ID
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Serial Number
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Device
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Make
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {sortedPreview.slice(0, 50).map((item, idx) => {
                    const hasErrors = item.validationErrors?.length > 0;
                    const rowClass = hasErrors
                      ? 'bg-red-50'
                      : item.isDuplicate
                        ? 'bg-amber-50'
                        : '';
                    return (
                      <tr key={idx} className={rowClass}>
                        <td className="px-3 py-2 text-sm">{item.row}</td>
                        <td className="px-3 py-2 text-sm">
                          {item.bylineDeviceId || (
                            <Badge variant="info">Missing</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-700">
                          <span
                            className={
                              item.isDuplicate && item.serialNumber
                                ? 'font-mono font-medium text-amber-800'
                                : ''
                            }
                          >
                            {item.serialNumber || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-sm">{item.device}</td>
                        <td className="px-3 py-2 text-sm">{item.make}</td>
                        <td className="px-3 py-2 text-sm">
                          {hasErrors ? (
                            <Badge variant="danger">Error</Badge>
                          ) : item.isDuplicate ? (
                            <div className="space-y-1">
                              <Badge variant="warning">
                                Duplicate
                                {item.duplicateOf?.deviceType
                                  ? `: ${item.duplicateOf.deviceType}`
                                  : item.duplicateMatchedOn
                                    ? `: ${item.duplicateMatchedOn}`
                                    : ''}
                              </Badge>
                              {item.fileDuplicateWith?.length > 0 && (
                                <div className="text-[11px] text-amber-700">
                                  Same serial as{' '}
                                  {item.fileDuplicateWith
                                    .map((p) => p.device || 'item')
                                    .join(', ')}
                                </div>
                              )}
                            </div>
                          ) : (
                            <Badge variant="success">OK</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Configuration */}
            <div className="space-y-4 bg-gray-50 p-4 rounded-lg">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 bg-white px-3 py-3">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="mt-1 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">
                  <span className="font-medium text-gray-900">
                    Replace existing inventory
                  </span>
                  <span className="mt-0.5 block text-gray-500">
                    Retire current active items for{' '}
                    {deviceTypesInFile.length > 0
                      ? deviceTypesInFile.join(', ')
                      : 'device types in this file'}
                    , then import this workbook as the new set.
                  </span>
                </span>
              </label>

              {replaceExisting && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Replace mode will retire existing{' '}
                  {deviceTypesInFile.length > 0
                    ? deviceTypesInFile.join(', ')
                    : 'matching'}{' '}
                  inventory before importing. Duplicate policy is ignored.
                </div>
              )}

              {!replaceExisting && (
                <div>
                  <Select
                    label="Duplicate Policy"
                    value={duplicatePolicy}
                    onChange={(e) => setDuplicatePolicy(e.target.value)}
                    placeholder=""
                    options={[
                      { value: 'skip', label: 'Skip duplicates' },
                      { value: 'update', label: 'Update existing records' },
                      { value: 'error', label: 'Error on duplicate' },
                    ]}
                  />
                </div>
              )}

              {missingIdCount > 0 && (
                <div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={autoGenerateIds}
                      onChange={(e) => setAutoGenerateIds(e.target.checked)}
                      className="rounded border-gray-300"
                    />
                    <span className="text-sm font-medium text-gray-700">
                      Auto-generate missing Byline Device IDs
                    </span>
                  </label>
                  {autoGenerateIds && (
                    <div className="mt-2">
                      <label className="block text-sm text-gray-600 mb-1">
                        Year (2-digit)
                      </label>
                      <Input
                        type="number"
                        min="20"
                        max="99"
                        value={idGenerationYear}
                        onChange={(e) => setIdGenerationYear(e.target.value)}
                        className="w-24"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={handleReset}>
                Back
              </Button>
              <Button
                onClick={handleImport}
                disabled={loading}
                icon={loading ? <Spinner size="sm" /> : null}
              >
                {replaceExisting
                  ? `Replace & Import ${totalRows} Rows`
                  : `Import ${totalRows} Rows`}
              </Button>
            </div>

            {error && (
              <div className="bg-red-50 p-3 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Results */}
        {step === 3 && importResult && (
          <div className="space-y-4">
            <div className="text-center">
              <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Import Complete
              </h3>
              <p className="text-sm text-gray-600">{importResult.msg}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-green-50 p-4 rounded-lg text-center">
                <div className="text-2xl font-bold text-green-600">
                  {importResult.imported}
                </div>
                <div className="text-sm text-gray-600">Imported</div>
              </div>
              {importResult.replaced > 0 && (
                <div className="bg-purple-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-purple-600">
                    {importResult.replaced}
                  </div>
                  <div className="text-sm text-gray-600">Replaced</div>
                </div>
              )}
              {importResult.updated > 0 && (
                <div className="bg-blue-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {importResult.updated}
                  </div>
                  <div className="text-sm text-gray-600">Updated</div>
                </div>
              )}
              {importResult.skipped > 0 && (
                <div className="bg-amber-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-amber-600">
                    {importResult.skipped}
                  </div>
                  <div className="text-sm text-gray-600">Skipped</div>
                </div>
              )}
            </div>

            {importResult.errors && importResult.errors.length > 0 && (
              <div className="bg-red-50 p-4 rounded-lg max-h-48 overflow-y-auto">
                <h4 className="text-sm font-medium text-red-800 mb-2">
                  Errors ({importResult.errors.length})
                </h4>
                <ul className="text-sm text-red-700 space-y-1">
                  {importResult.errors.slice(0, 10).map((err, idx) => (
                    <li key={idx}>
                      Row {err.row}: {err.error}
                    </li>
                  ))}
                  {importResult.errors.length > 10 && (
                    <li className="text-red-600 font-medium">
                      ... and {importResult.errors.length - 10} more errors
                    </li>
                  )}
                </ul>
              </div>
            )}

            {importResult.skippedItems && importResult.skippedItems.length > 0 && (
              <div className="bg-amber-50 p-4 rounded-lg max-h-64 overflow-y-auto">
                <h4 className="text-sm font-medium text-amber-800 mb-3">
                  Skipped Items ({importResult.skippedItems.length})
                </h4>
                <div className="space-y-2">
                  {importResult.skippedItems.map((item, idx) => (
                    <div key={idx} className="bg-white p-3 rounded border border-amber-200">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-medium text-gray-500">Row {item.row}</span>
                            {item.device && (
                              <Badge variant="info">{item.device}</Badge>
                            )}
                            {item.existingDevice && (
                              <span className="text-xs text-amber-700">
                                existing: {item.existingDevice}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-amber-700 font-medium">{item.reason}</div>
                          <div className="flex gap-3 mt-1 text-xs text-gray-600">
                            {item.serialNumber && (
                              <span>Serial: {item.serialNumber}</span>
                            )}
                            {item.bylineDeviceId && (
                              <span>ID: {item.bylineDeviceId}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-center">
              <Button onClick={handleComplete}>
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
