package com.salon.controller;

import com.salon.dto.request.CreateAppointmentRequest;
import com.salon.dto.response.AppointmentResponse;
import com.salon.entity.AppointmentStatus;
import com.salon.service.AppointmentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/appointments")
@RequiredArgsConstructor
public class AppointmentController {

    private final AppointmentService appointmentService;
    private final com.salon.service.BranchAccessService access;
    private final com.salon.service.EmployeeService employeeService;

    /**
     * Создать запись — клиент себе; ADMIN/OWNER/EMPLOYEE (мастер) — клиенту по clientId
     * POST /api/appointments
     */
    @PostMapping
    public ResponseEntity<AppointmentResponse> create(
            @Valid @RequestBody CreateAppointmentRequest req,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.create(req, auth.getName()));
    }

    /**
     * Мои записи (для клиента — свои, для admin — можно использовать /all)
     * GET /api/appointments/my
     */
    @GetMapping("/my")
    public ResponseEntity<List<AppointmentResponse>> my(Authentication auth) {
        return ResponseEntity.ok(appointmentService.getMyAppointments(auth.getName()));
    }

    /**
     * Записи текущего мастера
     * GET /api/appointments/master/my
     */
    @GetMapping("/master/my")
    @PreAuthorize("hasRole('EMPLOYEE')")
    public ResponseEntity<List<AppointmentResponse>> masterMy(Authentication auth) {
        return ResponseEntity.ok(appointmentService.getMasterAppointments(auth.getName()));
    }

    /**
     * Все записи — только ADMIN/OWNER
     * GET /api/appointments
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<List<AppointmentResponse>> getAll(
            @RequestParam(required = false) Long branchId, Authentication auth) {
        return ResponseEntity.ok(appointmentService.getAll(access.scope(auth.getName(), branchId)));
    }

    /**
     * ✅ Все записи с фильтром по датам (для админ-панели)
     * GET /api/appointments/filter?dateFrom=2026-07-01&dateTo=2026-07-31
     */
    @GetMapping("/filter")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<List<AppointmentResponse>> filterByDate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @RequestParam(required = false) Long branchId,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.getAppointmentsByDateRange(dateFrom, dateTo,
            access.scope(auth.getName(), branchId)));
    }

    /**
     * Записи конкретного сотрудника — ADMIN/OWNER/EMPLOYEE
     * GET /api/appointments/employee/{employeeId}
     */
    @GetMapping("/employee/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER','EMPLOYEE')")
    public ResponseEntity<List<AppointmentResponse>> byEmployee(@PathVariable Long employeeId, Authentication auth) {
        employeeService.assertCanView(employeeId, auth.getName());
        return ResponseEntity.ok(appointmentService.getByEmployee(employeeId));
    }

    /**
     * Одна запись по id
     * GET /api/appointments/{id}
     */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER','EMPLOYEE')")
    public ResponseEntity<AppointmentResponse> getById(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(appointmentService.getById(id, auth.getName()));
    }

    /**
     * Изменить статус — ADMIN/OWNER
     * PATCH /api/appointments/{id}/status?status=CONFIRMED
     */
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<AppointmentResponse> updateStatus(
            @PathVariable Long id,
            @RequestParam AppointmentStatus status,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.updateStatus(id, status, auth.getName()));
    }

    /**
     * Отменить запись — клиент свою, ADMIN/OWNER любую; мастер отменять не может
     * PATCH /api/appointments/{id}/cancel
     */
    @PatchMapping("/{id}/cancel")
    public ResponseEntity<AppointmentResponse> cancel(
            @PathVariable Long id,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.cancel(id, auth.getName()));
    }

    /**
     * 📊 ГРАФИК: Все записи за период (для отображения на календаре/графике)
     * GET /api/appointments/graph/all?from=2026-07-01T00:00:00&to=2026-07-31T23:59:59
     * Возвращает ВСЕ записи за период — для админа
     */
    @GetMapping("/graph/all")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<List<AppointmentResponse>> graphAll(
            @RequestParam java.time.LocalDateTime from,
            @RequestParam java.time.LocalDateTime to,
            @RequestParam(required = false) Long branchId,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.getAppointmentsBetween(from, to, access.scope(auth.getName(), branchId)));
    }

    /**
     * ✅ ГРАФИК: Только ПОДТВЕРЖДЕННЫЕ записи для админа за период
     * GET /api/appointments/schedule/all?from=...&to=...
     * Это для расписания - показывает только CONFIRMED и COMPLETED записи
     */
    @GetMapping("/schedule/all")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<List<AppointmentResponse>> scheduleAll(
            @RequestParam java.time.LocalDateTime from,
            @RequestParam java.time.LocalDateTime to,
            @RequestParam(required = false) Long branchId,
            Authentication auth) {
        return ResponseEntity.ok(appointmentService.getConfirmedAppointmentsBetween(from, to, access.scope(auth.getName(), branchId)));
    }

    /**
     * 📊 ГРАФИК: Записи сотрудника за период
     * GET /api/appointments/graph/employee/{employeeId}?from=2026-07-01T00:00:00&to=2026-07-31T23:59:59
     */
    @GetMapping("/graph/employee/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER','EMPLOYEE')")
    public ResponseEntity<List<AppointmentResponse>> graphEmployee(
            @PathVariable Long employeeId,
            @RequestParam java.time.LocalDateTime from,
            @RequestParam java.time.LocalDateTime to,
            Authentication auth) {
        employeeService.assertCanView(employeeId, auth.getName());
        return ResponseEntity.ok(appointmentService.getEmployeeAppointmentsBetween(employeeId, from, to));
    }

    /**
     * ✅ ГРАФИК: Только ПОДТВЕРЖДЕННЫЕ записи сотрудника за период (для расписания)
     * GET /api/appointments/schedule/employee/{employeeId}?from=...&to=...
     */
    @GetMapping("/schedule/employee/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER','EMPLOYEE')")
    public ResponseEntity<List<AppointmentResponse>> scheduleEmployee(
            @PathVariable Long employeeId,
            @RequestParam java.time.LocalDateTime from,
            @RequestParam java.time.LocalDateTime to,
            Authentication auth) {
        employeeService.assertCanView(employeeId, auth.getName());
        return ResponseEntity.ok(appointmentService.getConfirmedEmployeeAppointmentsBetween(employeeId, from, to));
    }
}
