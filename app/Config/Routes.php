<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
$routes->group('patients', ['filter' => 'auth'], static function ($routes) {
    $routes->get('', 'Patients::index');
    $routes->get('create', 'Patients::create');
    $routes->post('store', 'Patients::store');
    $routes->get('edit/(:num)', 'Patients::edit/$1');
    $routes->post('update/(:num)', 'Patients::update/$1');
    $routes->post('delete/(:num)', 'Patients::delete/$1');
});

$routes->get('/register', 'Auth::register');
$routes->post('/register', 'Auth::storeRegister');
$routes->get('/login', 'Auth::login');
$routes->post('/login', 'Auth::processLogin');
$routes->post('/logout', 'Auth::logout');
$routes->get('/', 'Auth::login');