import { useState, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Plus, Edit2, Trash2, GripVertical } from 'lucide-react';
import { Button, Badge, Spinner, Card } from '@/components/ui';
import { settingsAPI } from '@/services/api';
import DeviceTypeFormModal from './DeviceTypeFormModal';
import DeleteDeviceTypeModal from './DeleteDeviceTypeModal';

const DeviceTypesManager = () => {
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalLoading, setModalLoading] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedDeviceType, setSelectedDeviceType] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDeviceTypes();
  }, []);

  const fetchDeviceTypes = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await settingsAPI.getDeviceTypes();
      // Backend returns { success: true, deviceTypes: [...] }
      setDeviceTypes(response.data?.deviceTypes || []);
    } catch (err) {
      console.error('Failed to fetch device types:', err);
      setError(err.response?.data?.message || 'Failed to load device types');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setSelectedDeviceType(null);
    setShowFormModal(true);
  };

  const handleEdit = (deviceType) => {
    setSelectedDeviceType(deviceType);
    setShowFormModal(true);
  };

  const handleDelete = (deviceType) => {
    setSelectedDeviceType(deviceType);
    setShowDeleteModal(true);
  };

  const handleFormSubmit = async (data) => {
    try {
      setModalLoading(true);
      if (selectedDeviceType) {
        await settingsAPI.updateDeviceType(selectedDeviceType._id || selectedDeviceType.id, data);
      } else {
        await settingsAPI.createDeviceType(data);
      }
      await fetchDeviceTypes();
      setShowFormModal(false);
      setSelectedDeviceType(null);
    } catch (err) {
      console.error('Failed to save device type:', err);
      alert(err.response?.data?.message || 'Failed to save device type');
    } finally {
      setModalLoading(false);
    }
  };

  const handleDeleteConfirm = async (id) => {
    try {
      setModalLoading(true);
      await settingsAPI.deleteDeviceType(id);
      await fetchDeviceTypes();
      setShowDeleteModal(false);
      setSelectedDeviceType(null);
    } catch (err) {
      console.error('Failed to delete device type:', err);
      alert(err.response?.data?.message || 'Failed to delete device type');
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleActive = async (deviceType) => {
    try {
      await settingsAPI.toggleDeviceType(deviceType._id || deviceType.id);
      await fetchDeviceTypes();
    } catch (err) {
      console.error('Failed to toggle device type:', err);
      alert(err.response?.data?.message || 'Failed to toggle device type');
    }
  };

  const handleDragEnd = async (result) => {
    if (!result.destination) return;

    const items = Array.from(deviceTypes);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    // Optimistically update UI
    setDeviceTypes(items);

    // Create order array with updated sortOrder
    const orderArray = items.map((item, index) => ({
      id: item._id || item.id,
      sortOrder: index + 1,
    }));

    try {
      await settingsAPI.reorderDeviceTypes(orderArray);
      // Refresh to get server state
      await fetchDeviceTypes();
    } catch (err) {
      console.error('Failed to reorder device types:', err);
      alert(err.response?.data?.message || 'Failed to reorder device types');
      // Revert on error
      await fetchDeviceTypes();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <div className="p-6 text-center">
          <p className="text-danger-600">{error}</p>
          <Button onClick={fetchDeviceTypes} className="mt-4" size="sm">
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-charcoal-800">Device Types</h3>
          <p className="text-sm text-charcoal-500">
            Manage device types for the inventory system
          </p>
        </div>
        <Button onClick={handleAdd} leftIcon={<Plus className="w-4 h-4" />}>
          Add Device Type
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-surface-border bg-surface-muted/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Icon
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Description
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Sort Order
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-charcoal-600">
                  Actions
                </th>
              </tr>
            </thead>
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="device-types">
                {(provided) => (
                  <tbody
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                    className="divide-y divide-surface-border bg-surface-raised"
                  >
                    {deviceTypes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-charcoal-500">
                          No device types found. Click "Add Device Type" to create one.
                        </td>
                      </tr>
                    ) : (
                      deviceTypes.map((deviceType, index) => (
                        <Draggable
                          key={deviceType._id || deviceType.id}
                          draggableId={String(deviceType._id || deviceType.id)}
                          index={index}
                        >
                          {(provided, snapshot) => (
                            <tr
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`${
                                snapshot.isDragging ? 'bg-surface-muted shadow-lg' : ''
                              }`}
                            >
                              <td className="px-4 py-3 text-center">
                                <div
                                  {...provided.dragHandleProps}
                                  className="inline-flex cursor-grab text-charcoal-400 hover:text-charcoal-600"
                                >
                                  <GripVertical className="h-5 w-5" />
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className="text-2xl">{deviceType.icon || '📦'}</span>
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-medium text-charcoal-800">
                                  {deviceType.name}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span className="text-sm text-charcoal-600">
                                  {deviceType.description || '—'}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  onClick={() => handleToggleActive(deviceType)}
                                  className="cursor-pointer"
                                  title={`Click to ${deviceType.isActive ? 'deactivate' : 'activate'}`}
                                >
                                  <Badge variant={deviceType.isActive ? 'success' : 'gray'}>
                                    {deviceType.isActive ? 'Active' : 'Inactive'}
                                  </Badge>
                                </button>
                              </td>
                              <td className="px-4 py-3">
                                <span className="text-sm text-charcoal-600">
                                  {deviceType.sortOrder !== undefined ? deviceType.sortOrder : '—'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleEdit(deviceType)}
                                    className="rounded p-1.5 text-charcoal-600 hover:bg-surface-muted hover:text-primary-600"
                                    title="Edit"
                                  >
                                    <Edit2 className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(deviceType)}
                                    className="rounded p-1.5 text-charcoal-600 hover:bg-surface-muted hover:text-danger-600"
                                    title="Delete"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Draggable>
                      ))
                    )}
                    {provided.placeholder}
                  </tbody>
                )}
              </Droppable>
            </DragDropContext>
          </table>
        </div>
      </Card>

      <DeviceTypeFormModal
        isOpen={showFormModal}
        onClose={() => {
          setShowFormModal(false);
          setSelectedDeviceType(null);
        }}
        onSubmit={handleFormSubmit}
        deviceType={selectedDeviceType}
        loading={modalLoading}
      />

      <DeleteDeviceTypeModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setSelectedDeviceType(null);
        }}
        onConfirm={handleDeleteConfirm}
        deviceType={selectedDeviceType}
        loading={modalLoading}
      />
    </div>
  );
};

export default DeviceTypesManager;
