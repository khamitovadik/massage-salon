package com.salon.controller;

import com.salon.dto.response.HourSlotResponse;
import com.salon.entity.EmployeeSchedule;
import com.salon.entity.EmployeeWorkDay;
import com.salon.entity.TimeBlock;
import com.salon.service.ScheduleService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/schedule")
@RequiredArgsConstructor
public class ScheduleController {

    private final ScheduleService scheduleService;
    private final com.salon.service.EmployeeService employeeService;
    private final com.salon.service.BranchAccessService access;

    /**
     * Расписание сотрудника (для отображения).
     * GET /api/schedule/employee/{employeeId}
     */
    @GetMapping("/employee/{employeeId}")
    public ResponseEntity<List<EmployeeSchedule>> getSchedule(@PathVariable Long employeeId) {
        return ResponseEntity.ok(scheduleService.getSchedule(employeeId));
    }

    /**
     * Сохранить расписание сотрудника — ADMIN/OWNER.
     * PUT /api/schedule/employee/{employeeId}
     * Body: [{"dayOfWeek":"MONDAY","working":true,"workStart":"09:00","workEnd":"18:00"}, ...]
     */
    @PutMapping("/employee/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<List<EmployeeSchedule>> saveSchedule(
            @PathVariable Long employeeId,
            @RequestBody List<Map<String, Object>> days,
            Authentication auth) {
        employeeService.assertCanManage(employeeId, auth.getName());
        return ResponseEntity.ok(scheduleService.saveSchedule(employeeId, days));
    }

    /**
     * Свободные слоты для записи.
     * GET /api/schedule/slots?employeeId=1&serviceId=2&date=2026-07-01
     */
    @GetMapping("/slots")
    public ResponseEntity<List<String>> getSlots(
            @RequestParam Long employeeId,
            @RequestParam Long serviceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Long branchId) {
        return ResponseEntity.ok(scheduleService.getAvailableSlots(employeeId, serviceId, date, branchId));
    }

    /**
     * Часовые окошки мастера на дату (свободные и занятые).
     * Персонал видит в занятых окошках имя клиента, клиент — только «занято».
     * GET /api/schedule/hourly?employeeId=1&date=2026-07-01
     */
    @GetMapping("/hourly")
    public ResponseEntity<List<HourSlotResponse>> getHourly(
            @RequestParam Long employeeId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Long branchId,
            Authentication auth) {
        // Имена клиентов в окошках видят только те, кому можно смотреть записи этого мастера
        boolean staff = auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_CLIENT"))
            && employeeService.canView(employeeId, auth.getName());
        return ResponseEntity.ok(scheduleService.getHourlySlots(employeeId, date, staff, branchId));
    }

    /**
     * Добавить блокировку времени — ADMIN/OWNER.
     * POST /api/schedule/employee/{employeeId}/block
     * Body: {"date":"2026-07-05","startTime":"13:00","endTime":"14:00","reason":"Обед"}
     */
    @PostMapping("/employee/{employeeId}/block")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<TimeBlock> addBlock(
            @PathVariable Long employeeId,
            @RequestBody Map<String, String> body,
            Authentication auth) {
        employeeService.assertCanManage(employeeId, auth.getName());
        LocalDate date = LocalDate.parse(body.get("date"));
        LocalTime start = body.get("startTime") != null ? LocalTime.parse(body.get("startTime")) : null;
        LocalTime end = body.get("endTime") != null ? LocalTime.parse(body.get("endTime")) : null;
        return ResponseEntity.ok(scheduleService.addBlock(employeeId, date, start, end, body.get("reason")));
    }

    /**
     * Часы работы всех сотрудников по датам за период — для календаря расписания.
     * GET /api/schedule/days?from=2026-11-02&to=2026-11-08
     */
    @GetMapping("/days")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER','EMPLOYEE')")
    public ResponseEntity<List<EmployeeWorkDay>> getWorkDays(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long branchId,
            Authentication auth) {
        boolean employee = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_EMPLOYEE"));
        // Проверяем доступ к филиалу, но отдаём дни во всех филиалах: календарь должен показать,
        // что мастер в этот день работает в другой точке, а не «часы по обычному графику»
        if (!employee) access.scope(auth.getName(), branchId);
        return ResponseEntity.ok(scheduleService.getWorkDays(from, to, null));
    }

    /**
     * Задать часы работы сотрудника на дату — ADMIN/OWNER.
     * PUT /api/schedule/employee/{employeeId}/day/2026-11-05
     * Body: {"working":true,"workStart":"12:00","workEnd":"20:00"} или {"working":false}
     */
    @PutMapping("/employee/{employeeId}/day/{date}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<EmployeeWorkDay> saveWorkDay(
            @PathVariable Long employeeId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestBody Map<String, Object> body,
            Authentication auth) {
        employeeService.assertCanManage(employeeId, auth.getName());
        Long branchId = body.get("branchId") != null ? Long.valueOf(body.get("branchId").toString()) : null;
        if (branchId != null) access.assertManages(auth.getName(), branchId);
        boolean working = Boolean.TRUE.equals(body.get("working"));
        LocalTime start = body.get("workStart") != null ? LocalTime.parse((String) body.get("workStart")) : null;
        LocalTime end = body.get("workEnd") != null ? LocalTime.parse((String) body.get("workEnd")) : null;
        return ResponseEntity.ok(scheduleService.saveWorkDay(employeeId, date, working, start, end, branchId));
    }

    /**
     * Сбросить часы на дату к недельному расписанию — ADMIN/OWNER.
     * DELETE /api/schedule/employee/{employeeId}/day/2026-11-05
     */
    @DeleteMapping("/employee/{employeeId}/day/{date}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<Void> removeWorkDay(
            @PathVariable Long employeeId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Authentication auth) {
        employeeService.assertCanManage(employeeId, auth.getName());
        scheduleService.removeWorkDay(employeeId, date);
        return ResponseEntity.noContent().build();
    }

    /**
     * Удалить блокировку — ADMIN/OWNER.
     * DELETE /api/schedule/block/{blockId}
     */
    @DeleteMapping("/block/{blockId}")
    @PreAuthorize("hasAnyRole('ADMIN','OWNER')")
    public ResponseEntity<Void> removeBlock(@PathVariable Long blockId, Authentication auth) {
        Long employeeId = scheduleService.blockEmployeeId(blockId);
        if (employeeId != null) employeeService.assertCanManage(employeeId, auth.getName());
        scheduleService.removeBlock(blockId);
        return ResponseEntity.noContent().build();
    }
}
