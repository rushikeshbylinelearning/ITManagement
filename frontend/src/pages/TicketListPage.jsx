import React, { useState, useEffect, useCallback, useTransition } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Pencil, Search, Trash2 } from 'lucide-react';
import api from '@/services/api';
import TicketForm from '@/components/TicketForm';
import '../styles/AllocationPage.css';

const useDebounce = (value, delay) => {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
};

function TicketListPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialStatusFilter = searchParams.get('status') || 'all';

  const [tickets, setTickets] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentTicket, setCurrentTicket] = useState(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const [selectedTickets, setSelectedTickets] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);

  const debouncedSearchText = useDebounce(searchText, 400);
  const debouncedUserFilter = useDebounce(userFilter, 400);

  const user = JSON.parse(sessionStorage.getItem('user') || '{}');
  const isAdminOrTech = user.role === 'admin' || user.role === 'technician';

  const fetchTickets = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (debouncedSearchText) params.append('search', debouncedSearchText);
      if (isAdminOrTech && debouncedUserFilter) params.append('user', debouncedUserFilter);
      if (dateFilter) params.append('date', dateFilter);
      if (statusFilter && statusFilter !== 'all') params.append('status', statusFilter);

      const response = await api.get(`/tickets?${params.toString()}`);
      setTickets(response.data || []);
    } catch (error) {
      console.error('Failed to fetch tickets:', error);
      setTickets([]);
    } finally {
      setIsInitialLoading(false);
    }
  }, [debouncedSearchText, debouncedUserFilter, dateFilter, statusFilter, isAdminOrTech]);

  useEffect(() => {
    startTransition(() => {
      fetchTickets();
    });
  }, [fetchTickets]);

  useEffect(() => {
    const newSearchParams = new URLSearchParams(searchParams);
    if (statusFilter === 'all') {
      newSearchParams.delete('status');
    } else {
      newSearchParams.set('status', statusFilter);
    }
    navigate(`?${newSearchParams.toString()}`, { replace: true });
  }, [statusFilter, navigate, searchParams]);

  const handleOpenModal = (ticket = null) => {
    setCurrentTicket(ticket);
    setIsModalOpen(true);
  };
  const handleCloseModal = () => setIsModalOpen(false);
  const handleSave = () => {
    startTransition(() => {
      fetchTickets();
    });
  };

  const handleDeleteTicket = async (ticketId) => {
    if (window.confirm('Are you sure you want to permanently delete this ticket? This action cannot be undone.')) {
      try {
        await api.delete(`/tickets/${ticketId}`);
        startTransition(() => {
          fetchTickets();
        });
      } catch (error) {
        console.error('Failed to delete ticket:', error);
        alert('Failed to delete the ticket. Please try again.');
      }
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const allTicketIds = tickets.map((t) => t._id);
      setSelectedTickets(allTicketIds);
    } else {
      setSelectedTickets([]);
    }
  };

  const handleSelectOne = (e, ticketId) => {
    if (e.target.checked) {
      setSelectedTickets((prev) => [...prev, ticketId]);
    } else {
      setSelectedTickets((prev) => prev.filter((id) => id !== ticketId));
    }
  };

  const handleDeleteSelected = async () => {
    const numSelected = selectedTickets.length;
    if (numSelected === 0) return;

    if (window.confirm(`Are you sure you want to permanently delete ${numSelected} selected ticket(s)? This action cannot be undone.`)) {
      try {
        await api.post('/tickets/batch-delete', { ids: selectedTickets });
        setSelectedTickets([]);
        startTransition(() => {
          fetchTickets();
        });
      } catch (error) {
        console.error('Failed to delete selected tickets:', error);
        alert('Failed to delete the selected tickets. Please try again.');
      }
    }
  };

  const getStatusClass = (str) => (str || 'default').toLowerCase().replace(/\s+/g, '-');

  if (isInitialLoading) {
    return (
      <div className="allocation-page-container">
        <div className="allocation-page-feedback-wrapper">
          <div className="ticket-page-spinner" />
          <p className="allocation-page-loading-text">Loading Tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="allocation-page-container">
      <div className="allocation-content-wrapper">
        <header className="allocation-list-header">
          <h1 className="allocation-list-title">Support Tickets</h1>
          <button type="button" className="new-allocation-btn" onClick={() => handleOpenModal()}>
            <Plus className="h-4 w-4" aria-hidden /> New Ticket
          </button>
        </header>
        <div className="allocation-filters-container">
          <div className="filter-input-group">
            <Search className="filter-icon h-4 w-4" aria-hidden />
            <input
              type="text"
              className="filter-input has-icon"
              placeholder="Search by Component / Issue"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
          {isAdminOrTech ? (
            <input
              type="text"
              className="filter-input"
              placeholder="Filter by User"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
            />
          ) : null}
          <input
            type="date"
            className="filter-input"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
          <select
            className="filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>
          {isPending ? (
            <div className="ticket-page-spinner filtering-spinner" />
          ) : null}
        </div>
        <div className="scrollable-area">
          <div className="allocation-table-container">
            <table className="allocation-list-table">
              <thead>
                <tr>
                  {isAdminOrTech ? (
                    <th>
                      <input
                        type="checkbox"
                        onChange={handleSelectAll}
                        checked={tickets.length > 0 && selectedTickets.length === tickets.length}
                        disabled={tickets.length === 0}
                        title="Select all tickets on this page"
                      />
                    </th>
                  ) : null}
                  <th>Component</th>
                  <th>Issue</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Created By</th>
                  <th>Created At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody className={isPending ? 'is-filtering' : ''}>
                {tickets.length > 0 ? (
                  tickets.map((ticket) => (
                    <tr
                      key={ticket._id}
                      onClick={() => handleOpenModal(ticket)}
                      className={`clickable-row ${selectedTickets.includes(ticket._id) ? 'row-selected' : ''}`}
                    >
                      {isAdminOrTech ? (
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedTickets.includes(ticket._id)}
                            onChange={(e) => handleSelectOne(e, ticket._id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                      ) : null}
                      <td data-label="Component">{ticket.component || 'N/A'}</td>
                      <td data-label="Issue">{ticket.issue}</td>
                      <td data-label="Status">
                        <span className={`status-chip status-${getStatusClass(ticket.status)}`}>
                          {ticket.status || 'Unknown'}
                        </span>
                      </td>
                      <td data-label="Priority">
                        <span className={`status-chip priority-${getStatusClass(ticket.priority)}`}>
                          {ticket.priority || 'N/A'}
                        </span>
                      </td>
                      <td data-label="Created By">{ticket.createdBy?.name || 'N/A'}</td>
                      <td data-label="Created At">{new Date(ticket.createdAt).toLocaleString()}</td>
                      <td data-label="Actions" className="actions-cell" onClick={(e) => e.stopPropagation()}>
                        {(isAdminOrTech || ticket.createdBy?._id === user._id) && (
                          <button
                            type="button"
                            className="action-btn edit"
                            onClick={() => handleOpenModal(ticket)}
                            title="Edit Ticket"
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </button>
                        )}
                        {isAdminOrTech ? (
                          <button
                            type="button"
                            className="action-btn delete"
                            onClick={() => handleDeleteTicket(ticket._id)}
                            title="Delete Ticket"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={isAdminOrTech ? 8 : 7} style={{ textAlign: 'center', padding: 'var(--spacing-8)' }}>
                      No tickets found that match your criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <TicketForm
        open={isModalOpen}
        handleClose={handleCloseModal}
        ticket={currentTicket}
        onSave={handleSave}
      />
    </div>
  );
}

export default TicketListPage;
