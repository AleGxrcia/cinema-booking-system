using CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Repositories;

public interface IAuditoriumRepository
{
    Task<Auditorium?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);    
    Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> ExistsByNumberAsync(string number, CancellationToken cancellationToken = default);
    Task<bool> ExistsByNumberAsync(string number, Guid excludeId, CancellationToken cancellationToken = default);
    
    void Add(Auditorium auditorium);
    void Remove(Auditorium auditorium);
}
